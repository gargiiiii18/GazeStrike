"""Head tracking calibration and test window.

Place your head inside the outline. Hold still for a moment. The tracker
saves a center pose and then aims with head movement. No 9-point dot routine.
"""

import time
from pathlib import Path

import cv2
import dlib
import joblib
import numpy as np
import pyautogui

# --- Configuration ---
SCRIPT_DIR = Path(__file__).resolve().parent
PROJECT_DIR = SCRIPT_DIR.parent
DLIB_PREDICTOR_PATH = PROJECT_DIR / "models" / "shape_predictor_68_face_landmarks.dat"
MODEL_PATH = PROJECT_DIR / "models" / "head_model.pkl"
WEBCAM_ID = 0

DRAW_FACE_BOX = True
DRAW_ALL_LANDMARKS = False

# Saved model format
MODEL_VERSION = 2
MODEL_KIND = "head"
DEFAULT_GAIN_X = 0.16
DEFAULT_GAIN_Y = 0.14

# Head outline guide, as fractions of the camera frame
OUTLINE_HALF_W = 0.16
OUTLINE_HALF_H = 0.26

# Alignment rules
ALIGN_HOLD_SECONDS = 1.5
ALIGN_MIN_SPAN_FRAC = 0.40  # of outline width
ALIGN_MAX_SPAN_FRAC = 0.80  # of outline width
ALIGN_MAX_ROLL = 0.20       # radians
ALIGN_CENTER_TOL = 0.35     # of outline half size

# dlib 68-point landmark indices
LEFT_EYE_OUTER = 36
RIGHT_EYE_OUTER = 45
NOSE_TIP = 30

# --- Initialization ---
SCREEN_WIDTH, SCREEN_HEIGHT = pyautogui.size()

print("Loading Dlib models...")
try:
    detector = dlib.get_frontal_face_detector()
    predictor = dlib.shape_predictor(str(DLIB_PREDICTOR_PATH))
except RuntimeError as e:
    print(f"ERROR: Failed to load Dlib model from {DLIB_PREDICTOR_PATH}")
    print(e)
    exit()

print("Opening Webcam...")
cap = cv2.VideoCapture(WEBCAM_ID)
if not cap.isOpened():
    print(f"ERROR: Cannot open webcam ID {WEBCAM_ID}")
    exit()
print(f"Screen Resolution: {SCREEN_WIDTH}x{SCREEN_HEIGHT}")


# --- Helper Functions ---
def get_head_features(landmarks, frame_w, frame_h):
    """Head aim features: [nose_dx, nose_dy, roll, span_norm].

    nose_dx and nose_dy are the nose tip offset from the eye midpoint,
    divided by the eye span. This cancels camera distance and face size.
    roll is the eye line angle. span_norm is the eye span in the frame.
    """
    aspect = frame_w / float(frame_h)
    left = landmarks.part(LEFT_EYE_OUTER)
    right = landmarks.part(RIGHT_EYE_OUTER)
    nose = landmarks.part(NOSE_TIP)
    span = float(np.hypot(right.x - left.x, right.y - left.y))
    if span < 4.0:
        return None
    mid_x = (left.x + right.x) * 0.5
    mid_y = (left.y + right.y) * 0.5
    nose_dx = (nose.x - mid_x) / span
    nose_dy = (nose.y - mid_y) / span
    roll = float(np.arctan2(right.y - left.y, right.x - left.x))
    span_norm = span / frame_w * aspect
    return (nose_dx, nose_dy, roll, span_norm)


def predict_aim(features, model, screen_w, screen_h):
    """Map head features to screen pixels. Center pose aims at screen center."""
    if features is None or model is None:
        return None
    center_x, center_y = model["center"]
    aim_x = 0.5 + (features[0] - center_x) / model["gain_x"] * 0.5
    aim_y = 0.5 + (features[1] - center_y) / model["gain_y"] * 0.5
    aim_x = float(np.clip(aim_x, 0.0, 1.0))
    aim_y = float(np.clip(aim_y, 0.0, 1.0))
    return int(aim_x * screen_w), int(aim_y * screen_h)


def outline_geometry(frame_w, frame_h):
    cx, cy = frame_w // 2, frame_h // 2
    rx = int(frame_w * OUTLINE_HALF_W)
    ry = int(frame_h * OUTLINE_HALF_H)
    return cx, cy, rx, ry


def draw_head_outline(frame, color, frame_w, frame_h):
    cx, cy, rx, ry = outline_geometry(frame_w, frame_h)
    cv2.ellipse(frame, (cx, cy), (rx, ry), 0, 0, 360, color, 2)
    eye_y = cy - int(ry * 0.15)
    half = int(rx * 0.55)
    cv2.line(frame, (cx - half, eye_y), (cx + half, eye_y), color, 1)
    cv2.line(frame, (cx, eye_y), (cx, cy + int(ry * 0.35)), color, 1)


def check_alignment(landmarks, features, frame_w, frame_h):
    """Return (aligned, message). Uses the head outline as the target."""
    if features is None or landmarks is None:
        return False, "Show your face to the camera"
    cx, cy, rx, ry = outline_geometry(frame_w, frame_h)
    nose = landmarks.part(NOSE_TIP)
    left = landmarks.part(LEFT_EYE_OUTER)
    right = landmarks.part(RIGHT_EYE_OUTER)
    span = float(np.hypot(right.x - left.x, right.y - left.y))
    outline_w = rx * 2.0
    if abs(features[2]) > ALIGN_MAX_ROLL:
        return False, "Keep your head level"
    if span < outline_w * ALIGN_MIN_SPAN_FRAC:
        return False, "Move closer to the camera"
    if span > outline_w * ALIGN_MAX_SPAN_FRAC:
        return False, "Move back from the camera"
    if abs(nose.x - cx) > rx * ALIGN_CENTER_TOL or abs(nose.y - cy) > ry * ALIGN_CENTER_TOL:
        return False, "Center your head in the outline"
    return True, "Hold still"


def load_model():
    if not MODEL_PATH.exists():
        return None
    try:
        data = joblib.load(MODEL_PATH)
    except Exception:
        data = None
    if (not isinstance(data, dict) or data.get("kind") != MODEL_KIND
            or data.get("version") != MODEL_VERSION):
        print("Old eye-tracker model found. Ignore it. Align your head to make a new one.")
        return None
    return data


def save_model(model):
    joblib.dump(model, MODEL_PATH)


# --- Main Loop ---
model = load_model()
STATE = "TRACKING" if model is not None else "ALIGN"
align_samples = []
align_start = None
frame_count = 0

print("\nStarting Head Tracker...")
if STATE == "TRACKING":
    print("Loaded saved head model. Press 'c' to realign, 'q' to quit.")
else:
    print("Place your head in the outline. Press 'q' to quit.")

while True:
    ret, frame = cap.read()
    if not ret:
        break
    frame = cv2.flip(frame, 1)
    display_frame = frame.copy()
    frame_h, frame_w = frame.shape[:2]
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    faces = detector(gray)

    head_features = None
    landmarks = None
    if len(faces) > 0:
        face = faces[0]
        if DRAW_FACE_BOX:
            cv2.rectangle(display_frame, (face.left(), face.top()), (face.right(), face.bottom()), (90, 90, 90), 1)
        landmarks = predictor(gray, face)
        if DRAW_ALL_LANDMARKS:
            for n in range(68):
                cv2.circle(display_frame, (landmarks.part(n).x, landmarks.part(n).y), 1, (255, 255, 0), -1)
        head_features = get_head_features(landmarks, frame_w, frame_h)
        nose_abs = (landmarks.part(NOSE_TIP).x, landmarks.part(NOSE_TIP).y)
        cv2.circle(display_frame, nose_abs, 5, (0, 255, 0), 1)

    if STATE == "ALIGN":
        aligned, msg = check_alignment(landmarks, head_features, frame_w, frame_h)
        color = (0, 255, 0) if aligned else (0, 165, 255)
        draw_head_outline(display_frame, color, frame_w, frame_h)

        if aligned:
            if align_start is None:
                align_start = time.time()
                align_samples = []
            align_samples.append(head_features)
            held = time.time() - align_start
            frac = min(held / ALIGN_HOLD_SECONDS, 1.0)
            bar_w = 260
            cv2.rectangle(display_frame, (50, 90), (50 + bar_w, 110), (60, 60, 60), -1)
            cv2.rectangle(display_frame, (50, 90), (50 + int(bar_w * frac), 110), (0, 255, 0), -1)
            if held >= ALIGN_HOLD_SECONDS:
                arr = np.array(align_samples)
                center = (float(np.mean(arr[:, 0])), float(np.mean(arr[:, 1])))
                model = {
                    "version": MODEL_VERSION,
                    "kind": MODEL_KIND,
                    "center": center,
                    "gain_x": DEFAULT_GAIN_X,
                    "gain_y": DEFAULT_GAIN_Y,
                }
                save_model(model)
                STATE = "TRACKING"
                align_samples = []
                align_start = None
                print("Center pose saved. Head tracking is active.")
        else:
            align_start = None
            align_samples = []

        cv2.putText(display_frame, msg, (50, 50), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 255, 255), 2)
        cv2.putText(display_frame, "Place your head in the outline", (50, 140),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, (200, 200, 200), 1)

    elif STATE == "TRACKING":
        draw_head_outline(display_frame, (120, 120, 120), frame_w, frame_h)
        cv2.putText(display_frame, "HEAD TRACKING", (50, 50), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 255, 0), 2)
        cv2.putText(display_frame, "Press 'c' to realign  |  [ ] horizontal gain  - = vertical gain",
                    (50, 90), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 255), 1)
        if head_features is not None:
            aim = predict_aim(head_features, model, SCREEN_WIDTH, SCREEN_HEIGHT)
            if aim:
                frame_pt = (int(aim[0] / SCREEN_WIDTH * frame_w), int(aim[1] / SCREEN_HEIGHT * frame_h))
                cv2.circle(display_frame, frame_pt, 15, (255, 0, 255), 2)
                cv2.line(display_frame, (frame_pt[0] - 22, frame_pt[1]), (frame_pt[0] + 22, frame_pt[1]), (255, 0, 255), 2)
                cv2.line(display_frame, (frame_pt[0], frame_pt[1] - 22), (frame_pt[0], frame_pt[1] + 22), (255, 0, 255), 2)
                cv2.putText(display_frame, f"Aim: ({aim[0]}, {aim[1]})", (50, 130),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 0), 1)
        else:
            cv2.putText(display_frame, "Tracking Lost", (50, 130), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 255), 2)
        cv2.putText(display_frame, f"gain_x={model['gain_x']:.3f}  gain_y={model['gain_y']:.3f}",
                    (50, frame_h - 20), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (200, 200, 200), 1)

    cv2.imshow("Head Tracking", display_frame)
    key = cv2.waitKey(1) & 0xFF
    if key == ord('q'):
        break
    elif key == ord('c') and STATE != "ALIGN":
        print("\n--- Align your head in the outline ---")
        STATE = "ALIGN"
        align_samples = []
        align_start = None
    elif STATE == "TRACKING" and model is not None:
        changed = False
        if key == ord('['):
            model["gain_x"] = float(np.clip(model["gain_x"] * 0.9, 0.04, 0.6))
            changed = True
        elif key == ord(']'):
            model["gain_x"] = float(np.clip(model["gain_x"] * 1.1, 0.04, 0.6))
            changed = True
        elif key == ord('-'):
            model["gain_y"] = float(np.clip(model["gain_y"] * 0.9, 0.03, 0.5))
            changed = True
        elif key == ord('='):
            model["gain_y"] = float(np.clip(model["gain_y"] * 1.1, 0.03, 0.5))
            changed = True
        if changed:
            save_model(model)

cap.release()
cv2.destroyAllWindows()
print("Head Tracker Exited.")
