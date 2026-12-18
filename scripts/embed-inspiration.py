"""Build a local, color-free index from the Apple thumbnails cached by index-inspiration.mjs."""
import base64
import hashlib
import json
import sys
import urllib.request
from pathlib import Path

import numpy as np
import open_clip
import torch
from PIL import Image, ImageOps
from torchvision import transforms

root = Path(__file__).resolve().parents[1] / "src/resources"
cache = Path.home() / ".cache/alf-inspiration"
catalog = json.loads((root / "inspiration-catalog.generated.json").read_text())
apps = catalog["apps"]
weights = cache / "model.safetensors"
revision = "a6f597a30f7b82c51704746581f9a4e41421e878"
digest = "e6d1bd7789aa45192b3bf90570a789b478bae1b74ebcce7eddd908e83a2b7c31"
if not weights.exists():
    urllib.request.urlretrieve(
        f"https://huggingface.co/timm/vit_base_patch32_clip_224.openai/resolve/{revision}/open_clip_model.safetensors",
        weights.with_suffix(".part"),
    )
    weights.with_suffix(".part").replace(weights)
with weights.open("rb") as stream:
    if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
        raise ValueError(f"Checksum mismatch, remove {weights} and retry")

torch.set_num_threads(4)
device = "mps" if torch.backends.mps.is_available() else "cpu"
model = open_clip.create_model("ViT-B-32", pretrained=str(weights), device=device).eval()
tokenize = open_clip.get_tokenizer("ViT-B-32")
prepare = transforms.Compose([
    transforms.Resize((224, 224), interpolation=transforms.InterpolationMode.BICUBIC),
    transforms.ToTensor(),
    transforms.Normalize(open_clip.constants.OPENAI_DATASET_MEAN, open_clip.constants.OPENAI_DATASET_STD),
])


def unit(x):
    return x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-8)


def center(x):
    return unit(x - x.mean(axis=0))


@torch.inference_mode()
def encode(items, is_text=False):
    rows = []
    for i in range(0, len(items), 32):
        batch = items[i:i+32]
        if is_text:
            vector = model.encode_text(tokenize(batch).to(device), normalize=True)
        else:
            vector = model.encode_image(torch.stack(batch).to(device), normalize=True)
        rows.append(vector.cpu().numpy())
    return np.vstack(rows)


keys, pixels, layouts = [], [], []
for app in apps:
    for i, path in enumerate(app["screens"]):
        file = cache / "screens" / (hashlib.sha256(path.encode()).hexdigest() + ".jpg")
        with Image.open(file) as image:
            gray = ImageOps.autocontrast(image.convert("L"), cutoff=1)
            pixels.append(prepare(gray.convert("RGB")))
            y, x = np.gradient(np.asarray(gray.resize((96, 192)), dtype=np.float32))
            edges = np.hypot(x, y).reshape(16, 12, 8, 12).mean(axis=(1, 3))
            layouts.append(unit(np.sqrt(edges).ravel()))
        keys.append(f"{app['id']}/{i}")
    if "--sample" in sys.argv and len(keys) >= 64:
        print(encode(pixels).shape, device)
        sys.exit()

visual = encode(pixels)
layout = np.stack(layouts)
starts = np.cumsum([0] + [len(a["screens"]) for a in apps[:-1]])
means = unit(np.add.reduceat(visual, starts, axis=0))
titles = encode([f"a {a['category']} mobile app called {a['name']}" for a in apps], True)
np.savez(cache / "features.npz", visual=visual, layout=layout, means=means, titles=titles, starts=starts)
print(len(keys), device)



def pack(v):
    quantized = np.rint(v / max(1e-8, abs(v).max()) * 127).astype(np.int8)
    return base64.b64encode(quantized).decode()


def indexed(ids, vectors):
    return dict(zip(ids, map(pack, center(vectors)), strict=True))


intents = json.loads(Path(__file__).with_name("inspiration-intents.json").read_text())
index = {"version": catalog["version"], "images": indexed(keys, visual),
         "layouts": indexed(keys, layout), "titles": indexed([a["id"] for a in apps], titles),
         "products": indexed([a["id"] for a in apps], means)}
for group, phrases in intents.items():
    prompts = encode(["an app store screenshot showing " + p for p in phrases], True)
    def affinity(features):
        values = np.einsum("ik,jk->ij", features, prompts)
        return (values - values.mean(axis=0)) / np.maximum(1e-8, values.std(axis=0))

    if group == "purpose":
        scores = .6 * affinity(means) + .4 * affinity(titles)
        ids = [a["id"] for a in apps]
    else:
        scores = affinity(visual)
        ids = keys
    index[group] = {phrase: {"terms": terms, "scores": dict(zip(ids, values.astype(float).round(2).tolist(), strict=True))}
                    for (phrase, terms), values in zip(phrases.items(), scores.T, strict=True)}
(root / "visual-index.json").write_text(json.dumps(index, separators=(",", ":"), allow_nan=False) + "\n")
