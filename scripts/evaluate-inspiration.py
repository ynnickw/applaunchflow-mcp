"""Compare image-only retrieval on every cover. Pass the legacy RGB JSON as argv[1]."""
import base64
import json
import sys
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parents[1] / "src/resources"
apps = json.loads((root / "inspiration-catalog.generated.json").read_text())["apps"]
data = np.load(Path.home() / ".cache/alf-inspiration/features.npz")
starts = data["starts"]


def similarity(v):
    v = v - v.mean(axis=0)
    v /= np.maximum(1e-8, np.linalg.norm(v, axis=1, keepdims=True))
    return np.einsum("ik,jk->ij", v[starts], v)


def report(name, scores):
    by_app = np.maximum.reduceat(scores, starts, axis=1)
    np.fill_diagonal(by_app, -np.inf)
    nearest = np.argsort(-by_app, axis=1)[:, :5]
    pairs = [(a, apps[j]) for a, row in zip(apps, nearest) for j in row]
    tags = [set(a["tags"]) - {"dark-mode", "gradients"} for a in apps]
    overlap = [len(tags[i] & tags[j]) / max(1, len(tags[i] | tags[j]))
               for i, row in enumerate(nearest) for j in row]
    print(name, "category@5 %.2f%%" % (100*np.mean([a["category"] == b["category"] for a,b in pairs])),
          "style Jaccard@5 %.3f" % np.mean(overlap))
    for a, row in zip(apps, nearest):
        if a["name"].startswith(("Finch:", "Gentler Streak", "Hevy -", "Oura")):
            print(a["name"][:10], [apps[j]["name"][:15] for j in row])


if len(sys.argv) > 1:
    rgb = json.loads(Path(sys.argv[1]).read_text())
    v = np.stack([np.frombuffer(base64.b64decode(rgb[f"{a['id']}/{i}"]), np.uint8)
                  for a in apps for i in range(len(a["screens"]))]).astype(np.float32)
    report("RGB", -((v[starts, None] - v[None])**2).sum(axis=2))

visual, edges = similarity(data["visual"]), similarity(data["layout"])
report("Edges", edges)
report("CLIP", visual)
report("Combination", .8*visual + .2*edges)
