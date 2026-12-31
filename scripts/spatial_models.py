"""Evaluate monthly grid-count models on a time split and held-out spatial blocks."""

import base64
import gzip
import json
from pathlib import Path

import torch
from torch import nn

torch.set_num_threads(1)


def evaluate(city):
    d = json.loads(
        gzip.decompress(
            base64.b64decode(Path("public/" + city + "-history.txt").read_bytes())
        )
    )
    data = [{(y, x): n for y, x, n in s["cells"]} for s in d["series"]]
    coords = sorted(set.intersection(*(set(t) for t in data[:24])))
    values = torch.tensor([[t.get(c, float("nan")) for c in coords] for t in data])
    coords = torch.tensor(coords)
    # Four-by-four cell blocks are assigned deterministically before fitting.
    hold = (coords[:, 0] // 4 + 3 * (coords[:, 1] // 4)) % 5 == 0
    assert hold.any() and (~hold).any()
    dist = torch.cdist(
        coords.float() - coords.float().mean(0), coords.float() - coords.float().mean(0)
    )
    adj = ((dist > 0) & (dist <= 1.5)).float()
    adj[:, hold] = 0
    adj /= adj.sum(1, keepdim=True).clamp_min(1)
    x = torch.stack([values[i - 6 : i].T for i in range(6, 36)])
    y = values[6:]
    good = x.isfinite().all(-1) & y.isfinite()
    train = good.clone()
    train[24:] = False
    train[:, hold] = False
    test = good.clone()
    test[:24] = False
    mu = x[train].mean()
    sd = x[train].std()
    z = torch.nan_to_num((x - mu) / sd)

    class Graph(nn.Module):
        def __init__(self):
            super().__init__()
            self.encode = nn.Sequential(nn.Linear(6, 16), nn.ReLU())
            self.head = nn.Sequential(nn.Linear(32, 12), nn.ReLU(), nn.Linear(12, 1))

        def forward(self, v):
            h = self.encode(v)
            return self.head(torch.cat((h, adj @ h), -1)).squeeze(-1)

    class Temporal(nn.Module):
        def __init__(self):
            super().__init__()
            self.start = nn.Linear(2, 8)
            self.pos = nn.Parameter(torch.randn(1, 6, 8) * 0.1)
            self.attention = nn.TransformerEncoderLayer(
                8, 2, 16, dropout=0, batch_first=True
            )
            self.head = nn.Linear(8, 1)

        def forward(self, v):
            h = torch.stack([v, adj @ v], -1).reshape(-1, 6, 2)
            return self.head(self.attention(self.start(h) + self.pos)[:, -1]).reshape(
                v.shape[:2]
            )

    def fit(cls):
        torch.manual_seed(42)
        model = cls()
        opt = torch.optim.Adam(model.parameters(), lr=0.01)
        for _ in range(40):
            opt.zero_grad()
            p = model(z[:24])[train[:24]]
            loss = (p - (y[train] - mu) / sd).square().mean()
            loss.backward()
            opt.step()
        with torch.no_grad():
            return (model.eval()(z) * sd + mu).clamp_min(0)

    def metrics(pred):
        out = {}
        for name, subset in [("time", test & ~hold), ("block", test & hold)]:
            err = (pred - y)[subset].abs()
            assert len(err)
            out[name] = dict(
                n=len(err),
                mae=round(float(err.mean()), 2),
                rmse=round(float(err.square().mean().sqrt()), 2),
            )
        return out

    # Gamma prior estimated across training cells only. Posterior mean for six exposures.
    rates = values[:24, ~hold].mean(0)
    beta = rates.mean() / rates.var().clamp_min(0.01)
    posterior = (x.sum(-1) + rates.mean() * beta) / (6 + beta)
    local = adj @ values[:24].mean(0)
    local = torch.where(adj.sum(1) > 0, local, rates.mean())
    spatial = (x.sum(-1) + local * beta) / (6 + beta)
    results = {
        name: metrics(pred)
        for name, pred in [
            ("Last month", x[:, :, -1]),
            ("Six-month mean", x.mean(-1)),
            ("Gamma–Poisson", posterior),
            ("Spatial Gamma–Poisson", spatial),
            ("Graph network", fit(Graph)),
            ("Spatial transformer", fit(Temporal)),
        ]
    }
    return dict(
        cells=len(coords), held=int(hold.sum()), version=d["version"], results=results
    )


if __name__ == "__main__":
    result = {k: evaluate(k) for k in ["chi", "sf"]}
    Path("public/spatial-models.json").write_text(json.dumps(result, allow_nan=False))
