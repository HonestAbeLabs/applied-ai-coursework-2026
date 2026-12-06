"""Offline inference. Model scores are uncalibrated and do not establish recyclability."""
from pathlib import Path
import argparse, json, time
import torch
from torch import nn
from torchvision.models import mobilenet_v3_small, MobileNet_V3_Small_Weights
from PIL import Image, ImageOps
ROOT = Path(__file__).resolve().parents[1]

class WasteClassifier:
    def __init__(self, checkpoint=ROOT/'models/waste_classifier.pt'):
        torch.set_num_threads(4)
        saved = torch.load(checkpoint, map_location='cpu', weights_only=True)
        self.classes = saved['classes']
        self.backbone = mobilenet_v3_small(weights=None)
        self.backbone.classifier = nn.Identity()
        self.backbone.load_state_dict(saved['backbone'])
        hidden = saved['hidden']
        self.head = nn.Linear(576,len(self.classes)) if not hidden else nn.Sequential(nn.Linear(576,hidden),nn.ReLU(),nn.Dropout(.3),nn.Linear(hidden,len(self.classes)))
        self.head.load_state_dict(saved['head'])
        self.backbone.eval(); self.head.eval()
        self.mean, self.std = saved['mean'], saved['std']
        self.transform = MobileNet_V3_Small_Weights.IMAGENET1K_V1.transforms()

    def predict(self, image):
        start = time.perf_counter()
        with Image.open(image) as im:
            im = ImageOps.exif_transpose(im).convert('RGB')
            batch = self.transform(im).unsqueeze(0)
        with torch.inference_mode():
            probabilities = self.head((self.backbone(batch)-self.mean)/self.std).softmax(1)[0]
        ranked = sorted(zip(self.classes, probabilities.tolist()), key=lambda x:-x[1])
        score = ranked[0][1]
        return {'category':ranked[0][0], 'model_score':score,
                'review_suggested':score<.70,
                'top_three':[{'category':c,'score':p} for c,p in ranked[:3]],
                'elapsed_ms':round((time.perf_counter()-start)*1000,3),
                'guidance':'Check local disposal rules. This model estimates material category only. Scores are uncalibrated; the 0.70 review rule is a heuristic.'}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('image',type=Path)
    args=parser.parse_args()
    try: print(json.dumps(WasteClassifier().predict(args.image),indent=2))
    except (OSError,ValueError) as e: parser.exit(2,f'Cannot classify this image: {e}\n')
