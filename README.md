# 🧑‍✈️ PilotSight – Eye Gaze Tracking & Shooting Simulator

Welcome to **PilotSight**, an interactive simulator that leverages **eye gaze tracking** to aim and shoot virtual targets in real-time. This project combines **computer vision**, **machine learning**, and **game simulation** to create a dynamic, hands-free gaming experience.


---

## ✨ Highlights

- **Real-Time Eye Tracking:** Uses `dlib` and facial landmark models to track gaze.  
- **Machine Learning Integration:** Polynomial regression models (`gaze_model_x.pkl` & `gaze_model_y.pkl`) predict screen coordinates based on gaze.  
- **Interactive Shooting Simulator:**  
  - Crosshair follows your gaze.  
  - Targets move randomly at high speed.  
  - Targets explode into particles when hit.  
  - Continuous spawning keeps the gameplay fast-paced.  
- **Sound Effects:** Shooting sounds enhance the experience.  
- **Data Logging:** All events (shots, hits, gaze coordinates) are saved in `gaze_sim_log.csv`.  
- **Customizable HUD:** Score, hits, shots, and tracker status displayed in real-time.

---

```markdown

## 📁 Project Structure

PilotSight/
- app/
  - calibration.py          # Script for gaze calibration
  - gaze_sim_log.csv          # Logs all gaze and shooting events
  - real.py                   # Main simulator script
- images/
  - person3.png             # Sample target image
  - person5.png             # Sample target image
- models/
  - gaze_model_x.pkl        # Polynomial regression model for X-axis
  - gaze_model_y.pkl        # Polynomial regression model for Y-axis
  - shape_predictor_68_face_landmarks.dat  # Facial landmark predictor
- sound/
  - machine-gun-01.wav      # Sound effect for shooting


```

---

## 🚀 Getting Started

### Installation

1. Clone the repository:
```bash
git clone https://github.com/Abhishek3102/Pilot-Sight.git

````

2. Install dependencies:

```bash
pip install -r requirements.txt
```

3. Ensure a **working webcam** is connected for gaze tracking.

---

### Usage

1. **Calibration (Optional but Recommended)**

   ```bash
   python app/calibration.py
   ```

2. **Run the Simulator**

   ```bash
   python real.py
   ```

* **Controls:**

  * `Q` – Quit simulator
  * `P` – Pause/Resume
  * `R` – Reset score & targets
  * `S` – Capture screenshot
  * `F` – Trigger recalibration

* **Gameplay:**
  Look at the targets to aim. Auto-fire triggers when your gaze hovers over a target. Exploding targets spawn new ones continuously.

  # Snaps
  ![4be9e07d8c5e453f87d01a1bcece36bc 1](https://github.com/user-attachments/assets/ee95179d-d82e-471c-9545-1134c95cb6f7)


---

## 🧠 Who Can Benefit

* **Gamers:** Explore hands-free, gaze-controlled gameplay.
* **Researchers in HCI:** Study gaze-based interaction and attention.
* **Assistive Tech Developers:** Experiment with eye-controlled interfaces for accessibility.
* **Trainees & Professionals:** Improve reaction time and targeting precision.

---

## ⚡ Future Enhancements

* Adaptive difficulty with faster or smarter targets.
* Customizable target shapes, animations, and sound effects.
* Multiplayer gaze-based competitions.
* Machine learning models that improve with continued usage.

---

## 💬 Contact

**Developer:** Abhishek Pandey
**Email:** [Mail](mailto:betterpandey@gmail.com)

---

Thank you for exploring **PilotSight**! Eye-tracking has never been this interactive. 🎯



