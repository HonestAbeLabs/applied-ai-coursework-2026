
import json, cv2, numpy as np
from contextlib import asynccontextmanager
from fastapi import FastAPI, File, UploadFile, HTTPException
from ultralytics import YOLO

STATE = {}

@asynccontextmanager
async def lifespan(app):
    with open("active_config.json") as f:
        STATE["cfg"] = json.load(f)
    STATE["model"] = YOLO(STATE["cfg"]["weights"])     # load once, at startup
    yield
    STATE.clear()

app = FastAPI(title="Detection API", lifespan=lifespan)

@app.get("/health")
def health():
    cfg = STATE.get("cfg", {})
    return {"ready": "model" in STATE, "model_version": cfg.get("model_version"),
            "config_id": cfg.get("config_id"), "imgsz": cfg.get("imgsz")}

@app.post("/v1/detections")
async def detect(file: UploadFile = File(...)):
    data = await file.read()
    try:
        img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR) if data else None
    except cv2.error:
        img = None
    if img is None:
        raise HTTPException(status_code=400, detail="Upload is not a decodable image")

    cfg, model = STATE["cfg"], STATE["model"]
    r = model.predict(img, imgsz=cfg["imgsz"], conf=cfg["conf"], device=cfg["device"], batch=cfg["batch"], rect=cfg["rect"], verbose=False)[0]
    dets = [{"label": model.names[int(c)], "conf": round(float(p), 3), "box": [round(v, 1) for v in b]}
            for c, p, b in zip(r.boxes.cls.tolist(), r.boxes.conf.tolist(), r.boxes.xyxy.tolist())]
    return {"model_version": cfg["model_version"], "config_id": cfg["config_id"],
            "imgsz": cfg["imgsz"], "detections": dets}
